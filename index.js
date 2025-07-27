const { MongoClient, ServerApiVersion, ObjectId } = require('mongodb');
const express = require('express')
const cors = require('cors');
const { default: Stripe } = require('stripe');
const app = express()
require('dotenv').config()
const port = process.env.PORT || 3000
app.use(express.json())
app.use(cors());
const stripe = require('stripe')(process.env.PAYMENT_KEY)




const client = new MongoClient(process.env.MONGODB_URI, {
    serverApi: {
        version: ServerApiVersion.v1,
        strict: true,
        deprecationErrors: true,
    }
});

async function run() {
    try {
        const database = client.db("NewsWeek")
        const ArticleCollection = database.collection("Article")
        const SubscriptionCollection = database.collection("Subscription")
        const PaymentHistoryCollection = database.collection("Payment-History")
        const UserCollection = database.collection("User")
        const publisherCollection = database.collection("Publishers")

        app.post("/article", async (req, res) => {
            const data = req.body;
            try {
                const result = await ArticleCollection.insertOne(data);
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to add article")
            }
        });
        app.patch("/article", async (req, res) => {
            const { title, categories, publisher, description, image, tag, date, id } = req.body;
            const update = {
                $set: {
                    title, categories, publisher, description, image, tag, date, id
                }
            };

            console.log(update)
            try {
                const result = await ArticleCollection.updateOne({ _id: new ObjectId(id) }, update);
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to update")
            }
        });

        app.get("/articles", async (req, res) => {
            const email = req.query.email;
            const params = req.query.id;
            const filter = { status: "approved" }
            try {
                if (filter) {
                    const approveArticle = await ArticleCollection.find(filter).toArray();
                    return res.status(200).send(approveArticle);
                }
                if (email) {
                    const result = await ArticleCollection.find({ email: email }).toArray();
                    return res.status(200).send(result);
                }
                if (params) {
                    const result = await ArticleCollection.findOne({ _id: new ObjectId(params) });
                    return res.status(200).send(result);
                } else {
                    return res.status(400).send({ error: "Email query parameter is required" });
                }
            } catch (error) {
                res.status(500).send("Failed to find article");
            }
        });
        app.get("/all-articles", async (req, res) => {

            try {
                const result = await ArticleCollection.find().toArray();
                return res.status(200).send(result);
            }
            catch (error) {
                res.status(500).send("Failed to find article");
            }
        });
        app.get("/subscription", async (req, res) => {
            try {
                const result = await SubscriptionCollection.find().toArray();
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to find subscription")
            }
        })
        app.get("/payment", async (req, res) => {
            const id = req.query.id;
            const filter = { _id: new ObjectId(id) }
            try {
                const result = await SubscriptionCollection.findOne(filter)
                res.status(200).send(result)
            }
            catch {
                res.status(500).send("Failed to find subscription")
            }
        });

        app.post("/create-payment-intent", async (req, res) => {
            const { amount } = req.body;
            try {
                const paymentIntent = await stripe.paymentIntents.create({
                    amount,
                    currency: 'usd',
                });

                res.json({
                    clientSecret: paymentIntent.client_secret
                });
            } catch (error) {
                res.status(500).json({ error: error.message });
                console.log(error)
            }
        });

        app.post("/create-payment-history", async (req, res) => {
            const data = req.body;
            try {
                const result = await PaymentHistoryCollection.insertOne(data);
                res.status(200).send(result)
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });

        app.post("/user", async (req, res) => {
            const { email, displayName, photoURL, role, login_at } = req.body;
            const User = { email, displayName, photoURL, role, login_at };
            console.log(email, displayName, photoURL, role, login_at)
            try {
                const existingUser = await UserCollection.findOne({ email });
                console.log(existingUser)
                if (existingUser) {
                    return res.status(200).send({ message: "user already register", inserted: false });
                }
                const result = await UserCollection.insertOne(User);
                res.status(200).send(result)
            } catch (error) {
                res.status(500).json({ error: error.message });
            }
        });
        app.get("/users", async (req, res) => {
            try {
                const result = await UserCollection.find().toArray();
                res.status(200).send(result);
            } catch (error) {
                console.error("Error fetching users:", error);
                res.status(500).send("Failed to get users");
            }
        });
        app.patch("/user", async (req, res) => {
            const { displayName, photoURL, email } = req.body;
            const User = {
                $set: {
                    displayName,
                    photoURL
                }
            }
            console.log(email, displayName, photoURL)
            try {
                const filter = await UserCollection.findOne({ email });
                const result = await UserCollection.updateOne(filter, User);
                res.status(200).send(result)
            } catch (error) {
                console.log(error)
                res.status(500).json({ error: error.message });
            }
        });

        app.patch('/make-admin', async (req, res) => {
            const id = req.body
            console.log(id)
            try {
                const result = await UserCollection.updateOne(
                    { _id: new ObjectId(id) },
                    { $set: { role: "admin" } }
                );

                if (result.modifiedCount > 0) {
                    res.status(200).send({ message: "User promoted to admin successfully" });
                } else {
                    res.status(404).send({ message: "User not found or already admin" });
                }
            } catch (error) {
                console.log(error)
                console.error("Failed to make admin:", error);
                res.status(500).send({ error: "Internal Server Error" });
            }
        })

        app.delete('/articles/:id', async (req, res) => {
            const articleId = req.params.id;

            try {
                const query = { _id: new ObjectId(articleId) };
                const result = await ArticleCollection.deleteOne(query);

                if (result.deletedCount === 1) {
                    res.status(200).send({ message: 'Article deleted successfully' });
                } else {
                    res.status(404).send({ message: 'Article not found' });
                }
            } catch (error) {
                console.error('Error deleting article:', error);
                res.status(500).send({ error: error.message });
            }
        });

        app.post("/publisher", async (req, res) => {
            const { name, logo, description } = req.body;
            console.log(name, logo, description)
            try {

                if (!name || !logo || !description) {
                    return res.status(400).json({ message: "Name and logo are required" });
                }
                const newPublisher = {
                    name,
                    logo,
                    createdAt: new Date()
                };

                const result = await publisherCollection.insertOne(newPublisher);
                res.status(201).json({ message: "Publisher added successfully", insertedId: result.insertedId });
            } catch (err) {
                res.status(500).json({ error: "Internal server error", details: err.message });
            }
        });

        app.patch("/article-approve", async (req, res) => {
            try {
                const articleId = req.body.id;

                const filter = { _id: new ObjectId(articleId) };
                const updateDoc = {
                    $set: {
                        status: "approved", // Set status to approved
                    },
                };

                const result = await ArticleCollection.updateOne(filter, updateDoc);
                res.send(result);
            } catch (error) {
                console.error("Error approving article:", error);
                res.status(500).send({ message: "Internal Server Error" });
            }
        });
        
        app.patch("/article-decline", async (req, res) => {
            try {
                const articleId = req.body.id;

                const filter = { _id: new ObjectId(articleId) };
                const updateDoc = {
                    $set: {
                        status: "decline", // Set status to approved
                    },
                };

                const result = await ArticleCollection.updateOne(filter, updateDoc);
                res.send(result);
            } catch (error) {
                console.error("Error approving article:", error);
                res.status(500).send({ message: "Internal Server Error" });
            }
        });


        await client.db("admin").command({ ping: 1 });
        console.log("Pinged your deployment. You successfully connected to MongoDB!");
    } finally {

    }
}
run().catch(console.dir);

app.get('/', (req, res) => {
    res.send('NewsWeek  is C o o k i n g')
})


app.listen(port, () => {
    console.log(`Example app listening on port ${port}`)
})
